import { beforeAll, expect, it, vi } from "vitest";
import { POST } from "../apps/customer/app/api/complaints/route";
import { proposePlan } from "../apps/customer/lib/agent/investigate";
import { planSchema } from "../apps/customer/lib/agent/tools";

const mocks = vi.hoisted(() => ({
  rows: [] as unknown[][],
  lookup: vi.fn(),
  send: vi.fn(),
  upload: vi.fn(),
}));
vi.mock("../apps/customer/lib/customer-pool", () => ({
  getPool: () => ({
    async query(sql: string, values: unknown[]) {
      if (sql.includes("SELECT id FROM paymate_crm.transactions"))
        return mocks.lookup();
      if (sql.includes("INSERT INTO complaints")) {
        mocks.rows.push(values);
        return { rows: [{ id: values[0] }] };
      }
      return { rows: [] };
    }
  }),
}));
vi.mock("../apps/customer/lib/mail", () => ({
  sendComplaintReceived: mocks.send,
}));
vi.mock("../apps/customer/lib/storage", () => ({
  uploadComplaintScreenshot: mocks.upload,
  imageContentType: () => "image/png",
  deleteComplaintScreenshot: vi.fn(),
}));
beforeAll(() => {
  mocks.upload.mockResolvedValue("test-receipt");
  mocks.lookup.mockResolvedValue({ rows: [{ id: "PAY-1" }] });
});
function submission() {
  const body = new FormData();
  for (const [key, value] of Object.entries({
    fullName: "Demo Customer",
    email: "demo@example.com",
    complaintCategory: "payment_failed",
    complaintType: "gateway_timeout",
    transactionIdOrUtr: "PAY-1",
    complaintDescription: "The payment timed out.",
    dataProcessingConsent: "yes",
  }))
    body.set(key, value);
  body.set(
    "screenshot",
    new File(["test"], "receipt.png", { type: "image/png" }),
  );
  return new Request("http://localhost/api/complaints", {
    method: "POST",
    body,
  });
}
it("persists policy and routing results alongside the reviewed complaint when the planner is unavailable", async () => {
  vi.stubEnv("DATABASE_URL", "postgres://unused");
  vi.stubEnv("GROQ_API_KEY", "");
  try {
    const r = await POST(submission());
    expect(r.status).toBe(201);
    const data = await r.json();
    expect(data.investigation.state).toBe("awaiting_verification");
    const stored = JSON.parse(String(mocks.rows.at(-1)?.at(-1)));
    expect(stored.gate).toBe("STOP");
    expect(stored.plannerSource).toBe("policy_fallback");
    expect(stored.tools.map((t: { name: string }) => t.name)).toEqual([
      "lookup_transaction",
      "evaluate_policy",
      "route_case",
    ]);
    expect(mocks.send).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllEnvs();
  }
});
it.runIf(process.env.PAYMATE_TEST_MODEL === "1")(
  "checks the configured Groq model with synthetic classification fields",
  async () => {
    process.loadEnvFile(".env.local");
    expect(
      planSchema.safeParse(
        await proposePlan("refund_not_received", "bank_delay"),
      ).success,
    ).toBe(true);
  },
  20000,
);
