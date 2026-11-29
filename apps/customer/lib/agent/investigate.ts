import { z } from "zod";
import { createGroqClient, getGroqModel } from "../groq";
import { loadRootEnv } from "../load-root-env";
import type { SavedComplaint } from "../tools/complaint-submission";
import {
  decideIntake,
  lookupTransaction,
  planSchema,
  routeCase,
  toolSchemas,
} from "./tools";
export const investigationSchema = z.strictObject({
  version: z.literal(2),
  queue: toolSchemas.route_case.output.shape.queue,
  track: planSchema.shape.track,
  plannerSource: z.enum(["model", "policy_fallback"]),
  state: z.enum([
    "awaiting_reference",
    "awaiting_verification",
    "awaiting_reconciliation",
    "awaiting_approval",
    "resolved",
  ]),
  message: z.string().min(1),
  gate: z.enum(["STOP", "APPROVAL", "AUTO"]),
  rules: toolSchemas.evaluate_policy.output.shape.rules,
  tools: z.tuple([
    z.strictObject({
      name: z.literal("lookup_transaction"),
      result: toolSchemas.lookup_transaction.output,
    }),
    z.strictObject({
      name: z.literal("evaluate_policy"),
      result: toolSchemas.evaluate_policy.output,
    }),
    z.strictObject({
      name: z.literal("route_case"),
      result: toolSchemas.route_case.output,
    }),
  ]),
});
type Plan = z.infer<typeof planSchema>;
export async function proposePlan(
  category: string,
  issue: string,
): Promise<Plan> {
  loadRootEnv();
  const response = await createGroqClient().chat.completions.create(
    {
      model: getGroqModel(),
      temperature: 0,
      messages: [
        {
          role: "system",
          content:
            "Classify the reviewed support category and issue into one investigation track. You cannot authorize payments.",
        },
        { role: "user", content: JSON.stringify({ category, issue }) },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "investigation_plan",
          strict: true,
          schema: z.toJSONSchema(planSchema),
        },
      },
    },
    { timeout: 8000, maxRetries: 0 },
  );
  return planSchema.parse(
    JSON.parse(response.choices[0]?.message.content || "null"),
  );
}
export async function investigate(
  c: SavedComplaint,
  lookup: (ref: string, kind: "payment" | "order") => Promise<number>,
  planner = proposePlan,
) {
  let track: Plan["track"] = "payment_reconciliation",
    plannerSource = "policy_fallback";
  try {
    track = planSchema.parse(
      await planner(c.complaintCategory, c.complaintType),
    ).track;
    plannerSource = "model";
  } catch {
    /* Intake remains available during model outages. */
  }
  const lookupResult = await lookupTransaction(
    {
      reference: c.transactionIdOrUtr ?? c.orderId,
      kind: c.transactionIdOrUtr ? "payment" : "order",
    },
    lookup,
  );
  const gate = decideIntake(c);
  const rules = gate.rules;
  const handoff = routeCase({ track, match: lookupResult.match });
  const state =
    gate.gate === "AUTO"
      ? "resolved"
      : gate.gate === "APPROVAL"
        ? "awaiting_approval"
        : handoff.nextStep === "request_reference"
          ? "awaiting_reference"
          : handoff.nextStep === "reconcile_provider"
            ? "awaiting_reconciliation"
            : "awaiting_verification";
  const rupees = (gate.amountPaise / 100).toFixed(2);
  const message =
    state === "resolved"
      ? `Paymate AI refunded ₹${rupees} to the original payment method and closed the case.`
      : state === "awaiting_approval"
        ? "Paymate AI is waiting for a person to approve this refund."
        : state === "awaiting_reference"
          ? "Your case needs a transaction or order reference for reconciliation."
          : state === "awaiting_reconciliation"
            ? "Your case is open while payment records are reconciled."
            : "Your case is open for ownership and payment verification.";
  return investigationSchema.parse({
    version: 2,
    queue: handoff.queue,
    track,
    plannerSource,
    state,
    message,
    gate: gate.gate,
    rules,
    tools: [
      { name: "lookup_transaction", result: lookupResult },
      { name: "evaluate_policy", result: { ...gate, rules } },
      { name: "route_case", result: handoff },
    ],
  });
}
