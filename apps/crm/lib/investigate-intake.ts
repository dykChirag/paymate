import type { SavedComplaint } from "../../customer/lib/tools/complaint-submission";
import { investigate } from "../../customer/lib/agent/investigate";
import { database } from "./db";

type IntakeRow = {
  id: string;
  full_name: string;
  email: string;
  mobile_number: string | null;
  complaint_category: SavedComplaint["complaintCategory"];
  complaint_type: string;
  merchant_or_platform: string | null;
  payment_gateway: SavedComplaint["paymentGateway"];
  payment_method: SavedComplaint["paymentMethod"];
  transaction_id_or_utr: string | null;
  order_id: string | null;
  transaction_amount: string | number | null;
  complaint_description: string;
};

/** Investigates customer-portal cases that the CRM has not reviewed yet. */
export async function investigatePendingIntakes() {
  const sql = database();
  let rows: IntakeRow[];
  try {
    rows = await sql<IntakeRow[]>`
      select c.id::text as id, c.full_name, c.email, c.mobile_number, c.complaint_category,
             c.complaint_type, c.merchant_or_platform, c.payment_gateway, c.payment_method,
             c.transaction_id_or_utr, c.order_id, c.transaction_amount, c.complaint_description
      from complaints c
      join paymate_crm.complaints p on p.id = c.id::text
      where not exists (
        select 1 from paymate_crm.agent_actions a
        where a.complaint_id = p.id and a.tool = 'evaluate_policy'
      )
    `;
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "42P01" || code === "42703") return;
    throw error;
  }
  for (const row of rows) {
    try {
      await investigateOne(row);
    } catch (error) {
      console.error(
        "[crm] investigate",
        (error as { code?: string }).code ||
          (error instanceof Error ? error.name : "error"),
      );
    }
  }
  try {
    await sql`
      update paymate_crm.complaints
      set status = 'Blocked', updated_at = now()
      where status = 'Investigating' and investigation->>'gate' = 'STOP'
    `;
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "42P01" || code === "42703") return;
    throw error;
  }
}

async function investigateOne(row: IntakeRow) {
  const sql = database();
  const started = Date.now();
  const result = await investigate(toSaved(row), async (ref, kind) => {
    const found =
      kind === "payment"
        ? await sql`
            select id from paymate_crm.transactions
            where complaint_id <> ${row.id} and (id = ${ref} or utr = ${ref})
            limit 2
          `
        : await sql`
            select id from paymate_crm.transactions
            where complaint_id <> ${row.id} and order_id = ${ref}
            limit 2
          `;
    return found.length;
  });
  const notes = [
    result.message,
    `Queue: ${result.queue}`,
    `Track: ${result.track}`,
    `Gate: ${result.gate}`,
    result.rules.join(", "),
  ].join("\n");
  const duration = ((Date.now() - started) / 1000).toFixed(1) + " s";
  const policy = `${result.gate} · ${result.rules.join(", ")}`;
  const status =
    result.gate === "AUTO"
      ? "Resolved"
      : result.gate === "APPROVAL"
        ? "Awaiting approval"
        : "Blocked";
  const refundStatus = result.gate === "AUTO" ? "Verified" : "Not initiated";
  await sql.begin(async (tx) => {
    await tx`alter table paymate_crm.complaints add column if not exists investigation jsonb`;
    await tx`
      update paymate_crm.complaints
      set notes = ${notes},
          owner = 'Paymate AI',
          status = ${status},
          resolution = ${result.gate === "AUTO" ? "AI" : "Open"},
          resolution_minutes = ${result.gate === "AUTO" ? 1 : 0},
          investigation = ${tx.json(result)},
          updated_at = now()
      where id = ${row.id}
    `;
    await tx`
      update paymate_crm.transactions
      set refund_status = ${refundStatus}
      where complaint_id = ${row.id}
    `;
    await tx`
      update paymate_crm.activity
      set description = ${result.message}, metadata = ${notes}
      where id = ${`EVT-${row.id}-agent`}
    `;
    await tx`
      insert into paymate_crm.agent_actions (
        id, complaint_id, tool, category, target, risk, policy, status, duration, created_at
      ) values
        (${`ACT-${row.id}-lookup`}, ${row.id}, 'lookup_transaction', 'Read',
         ${result.tools[0].result.match}, 'Low', ${policy}, 'Completed', ${duration}, now()),
        (${`ACT-${row.id}-policy`}, ${row.id}, 'evaluate_policy', 'Read',
         'Policy engine', 'Low', ${policy}, 'Completed', ${duration}, now()),
        (${`ACT-${row.id}-route`}, ${row.id}, 'route_case', 'Read',
         ${result.queue}, 'Low', ${policy}, 'Completed', ${duration}, now())
      on conflict (id) do nothing
    `;
    if (result.gate === "AUTO") {
      await tx`
        insert into paymate_crm.agent_actions (
          id, complaint_id, tool, category, target, risk, policy, status, duration, created_at
        ) values
          (${`ACT-${row.id}-refund`}, ${row.id}, 'simulate_refund', 'Write',
           'accepted', 'Low', ${policy}, 'Completed', ${duration}, now()),
          (${`ACT-${row.id}-verify`}, ${row.id}, 'verify_refund', 'Read',
           'verified', 'Low', ${policy}, 'Completed', ${duration}, now())
        on conflict (id) do nothing
      `;
    }
  });
}

function toSaved(row: IntakeRow): SavedComplaint {
  const amount = Number(row.transaction_amount);
  return {
    fullName: row.full_name,
    email: row.email,
    mobileNumber: row.mobile_number,
    complaintCategory: row.complaint_category,
    complaintType: row.complaint_type,
    merchantOrPlatform: row.merchant_or_platform,
    paymentGateway: row.payment_gateway,
    paymentMethod: row.payment_method,
    transactionIdOrUtr: row.transaction_id_or_utr,
    orderId: row.order_id,
    transactionAmount: Number.isFinite(amount) ? amount : null,
    transactionDate: null,
    complaintDescription: row.complaint_description,
    screenshotName: "payment-screenshot",
    dataProcessingConsent: true,
  };
}
