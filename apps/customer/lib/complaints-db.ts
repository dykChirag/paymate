import { Pool } from "pg";
import type { SavedComplaint } from "./tools/complaint-submission";
import { loadRootEnv } from "./load-root-env";

let pool: Pool | null = null;
let ready: Promise<void> | null = null;

function getPool(): Pool {
  loadRootEnv();
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  pool ??= new Pool({ connectionString, max: 3 });
  return pool;
}

async function ensureTable(): Promise<void> {
  if (ready) return ready;
  ready = getPool()
    .query(`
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
    `)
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
): Promise<string> {
  await ensureTable();
  const result = await getPool().query<{ id: string }>(
    `INSERT INTO complaints (
      id, full_name, email, mobile_number, complaint_category, complaint_type,
      merchant_or_platform, payment_gateway, payment_method, transaction_id_or_utr,
      order_id, transaction_amount, transaction_date, complaint_description,
      screenshot_name, screenshot_key, data_processing_consent
    ) VALUES (
      $1, $2, $3, $4, $5, $6,
      $7, $8, $9, $10,
      $11, $12, $13, $14,
      $15, $16, $17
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
    ],
  );
  const savedId = result.rows[0]?.id;
  if (!savedId) throw new Error("Complaint was not saved");
  return savedId;
}
