import { createRequire } from "node:module";
import { resolve } from "node:path";
import { expect, it, vi } from "vitest";
import {
  insertComplaint,
  listInvestigations,
} from "../apps/customer/lib/complaints-db";
import { randomUUID } from "node:crypto";
const holder = vi.hoisted(() => ({
  client: null as null | { query: Function },
}));
vi.mock("../apps/customer/lib/customer-pool", () => ({
  getPool: () => holder.client,
}));
it.runIf(process.env.PAYMATE_TEST_NEON === "1")(
  "saves and reads a synthetic investigation in a rolled-back Neon transaction",
  async () => {
    process.loadEnvFile(".env.local");
    const { Client } = createRequire(resolve("apps/customer/package.json"))(
      "pg",
    );
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    holder.client = client;
    try {
      await client.query("BEGIN");
      const schema = "agent_test_" + randomUUID().replaceAll("-", "");
      await client.query("CREATE SCHEMA " + schema);
      await client.query("SET LOCAL search_path TO " + schema);
      const saved = await insertComplaint(
        randomUUID(),
        {
          fullName: "Demo Customer",
          email: "demo@example.com",
          mobileNumber: null,
          complaintCategory: "refund_not_received",
          complaintType: "bank_delay",
          merchantOrPlatform: null,
          paymentGateway: null,
          paymentMethod: null,
          transactionIdOrUtr: "PAY-91024",
          orderId: null,
          transactionAmount: null,
          transactionDate: null,
          complaintDescription: "Synthetic refund tracking test",
          screenshotName: "sample.png",
          dataProcessingConsent: true,
        },
        "fixture-only",
      );
      const [review] = await listInvestigations(saved.id, 1);
      expect(review.investigation.tools[0].result.match).toBe("unique");
      expect(review.investigation.gate).toBe("STOP");
      expect(review.investigation.plannerSource).toBe("model");
    } finally {
      await client.query("ROLLBACK");
      await client.end();
      holder.client = null;
    }
  },
  30000,
);
