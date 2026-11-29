import { expect, it } from "vitest";
import {
  evaluate,
  type Evidence,
  type Rule,
} from "../apps/customer/lib/agent/policy";
import { fixture, replay } from "../apps/customer/lib/agent/replay";
import {
  decideIntake,
  lookupTransaction,
  contracts,
} from "../apps/customer/lib/agent/tools";
import { POST } from "../apps/crm/app/api/agent/replay/route";
const conditions: Partial<Record<Rule, Partial<Evidence>>> = {
  "POL-001": { captured: false },
  "POL-002": { paymentRemaining: 50 },
  "POL-004": { method: "mandate" },
  "POL-005": { withinWindow: false },
  "POL-006": { cancellationEligible: false },
  "POL-007": { method: "postpaid", sourceOnly: false },
  "POL-009": { method: "credit_card", instant: true },
  "POL-010": { instant: true, tokenValid: false },
  "POL-011": { sourceOnly: false },
  "POL-012": { rail: "pending" },
  "POL-013": { rail: "reversal" },
  "POL-014": { rail: "missing_credit" },
  "POL-015": { available: false },
  "POL-016": { dispute: "unknown" },
  "POL-017": { deadlineAlert: true },
  "POL-018": { codeValid: false },
  "POL-020": { owned: false },
  "POL-022": { callerAllowed: false },
  "POL-023": { related: 500000 },
  "POL-024": { count24h: 3 },
  "POL-025": { uncertainDelivery: true },
  "POL-026": { exactEntities: false },
  "POL-027": { intent: "conflict" },
  "POL-028": { reservationAvailable: false },
  "POL-029": { outcome: "unknown" },
  "POL-030": { providerEventValid: false },
  "POL-031": { approvalValid: false },
  "POL-032": { fresh: false },
  "POL-033": { breakerClosed: false },
};
it.each(Object.entries(conditions))(
  "applies %s before dispatch",
  (rule, patch) => {
    const decision = evaluate({ ...fixture("PM-001"), ...patch });
    expect(decision.rules).toContain(rule);
    expect(decision.amountPaise).toBe(0);
  },
);
it("refunds a self-filed failed order automatically", () => {
  expect(
    decideIntake({
      fullName: "Rohan Kulkarni",
      email: "rohan.kulkarni.solved@example.com",
      complaintType: "debit_success_order_failed",
      transactionAmount: 1499,
      transactionIdOrUtr: "429184726153",
      orderId: "SWG-20491837",
      dataProcessingConsent: true,
    }),
  ).toMatchObject({ gate: "AUTO", rules: ["POL-003"], amountPaise: 149900 });
});
it("still stops a complaint with no payment reference", () => {
  const decision = decideIntake({
    fullName: "Rohan Kulkarni",
    email: "rohan.kulkarni.solved@example.com",
    complaintType: "debit_success_order_failed",
    transactionAmount: 1499,
    transactionIdOrUtr: null,
    orderId: null,
    dataProcessingConsent: true,
  });
  expect(decision.gate).toBe("STOP");
  expect(decision.rules).toContain("POL-032");
});
it("applies the source wallet adjustment once", () => {
  expect(
    evaluate({ ...fixture("PM-001"), method: "wallet", cashback: 100 }),
  ).toEqual({
    gate: "AUTO",
    amountPaise: 149800,
    rules: ["POL-003", "POL-008"],
  });
});
it("hard stops take precedence over approvals", () => {
  expect(evaluate({ ...fixture("PM-022"), owned: false }).gate).toBe("STOP");
});
it("rejects missing evidence and additional tool arguments", async () => {
  expect(evaluate({}).gate).toBe("STOP");
  await expect(
    lookupTransaction({ reference: null, force: true }, async () => 1),
  ).rejects.toThrow();
  for (const contract of Object.values(contracts()))
    if ("anyOf" in contract.input) {
      for (const variant of contract.input.anyOf as {
        additionalProperties?: boolean;
      }[])
        expect(variant.additionalProperties).toBe(false);
    } else expect(contract.input.additionalProperties).toBe(false);
});
it.each(
  [
    "AUTO",
    "AUTO",
    "AUTO",
    "STOP",
    "STOP",
    "STOP",
    "STOP",
    "STOP",
    "STOP",
    "AUTO",
    "AUTO",
    "AUTO",
    "STOP",
    "STOP",
    "AUTO",
    "STOP",
    "STOP",
    "STOP",
    "STOP",
    "STOP",
    "STOP",
    "APPROVAL",
    "APPROVAL",
    "APPROVAL",
    "STOP",
    "AUTO",
    "STOP",
    "STOP",
  ].map((gate, i) => ["PM-" + String(i + 1).padStart(3, "0"), gate]),
)("V2 financial gate for %s", async (scenario, gate) => {
  const r = replay({ scenario });
  expect(r.decision.gate).toBe(gate);
  expect(r.trace.some((t) => t.tool === "simulate_refund")).toBe(
    gate === "AUTO",
  );
});
it("rejects a client-supplied policy override", async () => {
  const r = await POST(
    new Request("http://localhost/api/agent/replay", {
      method: "POST",
      body: JSON.stringify({ scenario: "PM-022", cap: 9999999 }),
    }),
  );
  expect(r.status).toBe(400);
});
it("keeps provider reconciliation failures open", async () => {
  expect(
    await lookupTransaction(
      { kind: "payment", reference: "PAY-1" },
      async () => {
        throw Error();
      },
    ),
  ).toEqual({ match: "unavailable" });
});
import { verifySettlement } from "../apps/customer/lib/agent/settlement";
const expected = {
  intentId: "intent-1",
  paymentId: "pay-1",
  expectedPaise: 100,
};
const record = {
  intentId: "intent-1",
  paymentId: "pay-1",
  amountPaise: 100,
  currency: "INR",
  destination: "original",
  status: "processed",
};
it.each([
  [null, "pending"],
  [{ ...record, status: "pending" }, "pending"],
  [{ ...record, status: "failed" }, "mismatch"],
  [{ ...record, paymentId: "unrelated" }, "mismatch"],
  [{ ...record, intentId: "other" }, "mismatch"],
  [{ ...record, amountPaise: 1 }, "mismatch"],
  [record, "verified"],
] as const)("validates independent settlement evidence", (value, state) => {
  expect(verifySettlement(expected, value).state).toBe(state);
});
import { MockRefundLedger } from "../apps/customer/lib/agent/settlement";
it("reserves once and rechecks policy before mock dispatch", () => {
  const evidence = fixture("PM-001"),
    ledger = new MockRefundLedger("payment", () => evidence);
  const args = {
    amountPaise: evidence.requested,
    intentId: "one",
    paymentId: "payment",
    destination: "original",
  };
  expect(ledger.reserve(args).state).toBe("accepted");
  expect(ledger.reserve(args).state).toBe("already_reserved");
  for (const override of [
    { intentId: "two" },
    { paymentId: "other" },
    { amountPaise: 1 },
  ])
    expect(ledger.reserve({ ...args, ...override }).state).toBe("blocked");
  evidence.breakerClosed = false;
  expect(ledger.reserve(args).state).toBe("blocked");
});
