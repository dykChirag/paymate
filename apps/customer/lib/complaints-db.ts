import { getPool } from "./customer-pool";
import type { SavedComplaint } from "./tools/complaint-submission";

import { investigate, investigationSchema } from "./agent/investigate";

async function countLedgerMatches(
  ref: string,
  kind: "payment" | "order",
): Promise<number> {
  const result = await getPool().query(
    kind === "payment"
      ? "SELECT id FROM paymate_crm.transactions WHERE id=$1 OR utr=$1 LIMIT 2"
      : "SELECT id FROM paymate_crm.transactions WHERE order_id=$1 LIMIT 2",
    [ref],
  );
  return result.rows.length;
}

let ready: Promise<void> | null = null;

async function ensureTable(): Promise<void> {
  if (ready) return ready;
  ready = getPool()
    .query(
      `
      CREATE TABLE IF NOT EXISTS complaints (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        full_name text NOT NULL,
        email text NOT NULL,
        mobile_number text,
        complaint_category text NOT NULL,
        complaint_type text NOT NULL,
        merchant_or_platform text,
        payment_gateway text,
        payment_method text,
        transaction_id_or_utr text,
        order_id text,
        transaction_amount numeric(12, 2),
        transaction_date date,
        complaint_description text NOT NULL,
        screenshot_name text NOT NULL,
        screenshot_key text,
        data_processing_consent boolean NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      ALTER TABLE complaints ADD COLUMN IF NOT EXISTS screenshot_key text;
      ALTER TABLE complaints ADD COLUMN IF NOT EXISTS investigation jsonb;
    `,
    )
    .then(() => undefined)
    .catch((err: unknown) => {
      ready = null;
      throw err;
    });
  return ready;
}

export async function insertComplaint(
  id: string,
  complaint: SavedComplaint,
  screenshotKey: string,
) {
  await ensureTable();
  const investigation = await investigate(complaint, countLedgerMatches);
  const result = await getPool().query<{ id: string }>(
    `INSERT INTO complaints (
      id, full_name, email, mobile_number, complaint_category, complaint_type,
      merchant_or_platform, payment_gateway, payment_method, transaction_id_or_utr,
      order_id, transaction_amount, transaction_date, complaint_description,
      screenshot_name, screenshot_key, data_processing_consent, investigation
    ) VALUES (
      $1, $2, $3, $4, $5, $6,
      $7, $8, $9, $10,
      $11, $12, $13, $14,
      $15, $16, $17, $18::jsonb
    ) RETURNING id`,
    [
      id,
      complaint.fullName,
      complaint.email,
      complaint.mobileNumber,
      complaint.complaintCategory,
      complaint.complaintType,
      complaint.merchantOrPlatform,
      complaint.paymentGateway,
      complaint.paymentMethod,
      complaint.transactionIdOrUtr,
      complaint.orderId,
      complaint.transactionAmount,
      complaint.transactionDate,
      complaint.complaintDescription,
      complaint.screenshotName,
      screenshotKey,
      complaint.dataProcessingConsent,
      JSON.stringify(investigation),
    ],
  );
  const savedId = result.rows[0]?.id;
  if (!savedId) throw new Error("Complaint was not saved");
  return {
    id: savedId,
    state: investigation.state,
    message: investigation.message,
  };
}
export async function listInvestigations(id: string | null, limit: number) {
  await ensureTable();
  const result = await getPool().query(
    "SELECT id,created_at,investigation FROM complaints WHERE investigation IS NOT NULL AND ($1::uuid IS NULL OR id=$1::uuid) ORDER BY created_at DESC,id LIMIT $2",
    [id, limit],
  );
  return result.rows.map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    investigation: investigationSchema.parse(row.investigation),
  }));
}
