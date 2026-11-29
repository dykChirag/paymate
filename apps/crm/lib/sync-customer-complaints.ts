import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { TransactionSql } from "postgres";
import { database } from "./db";
import { investigatePendingIntakes } from "./investigate-intake";

const categories: Record<string, string> = {
  payment_failed: "Payment failed",
  double_charge: "Double charge",
  unauthorized_transaction: "Unauthorized transaction",
  refund_not_received: "Refund not received",
  amount_mismatch: "Amount mismatch",
  other: "Other",
};
const types: Record<string, string> = {
  debit_success_order_failed: "Debit success, order failed",
  gateway_timeout: "Gateway timeout",
  bank_declined: "Bank declined",
  upi_pending: "UPI pending",
  same_order_twice: "Same order charged twice",
  retry_duplicate: "Retry duplicate",
  subscription_duplicate: "Subscription duplicate",
  card_not_present: "Card not present",
  stolen_credentials: "Stolen credentials",
  unknown_merchant: "Unknown merchant",
  merchant_approved_pending: "Merchant approved, refund pending",
  bank_delay: "Bank delay",
  partial_refund_missing: "Partial refund missing",
  overcharged: "Overcharged",
  under_refunded: "Under-refunded",
  currency_conversion: "Currency conversion",
  general_inquiry: "General inquiry",
  other: "Other",
};
const gateways: Record<string, string> = {
  razorpay: "Razorpay",
  payu: "PayU",
  cashfree: "Cashfree",
  phonepe: "PhonePe",
  paytm: "Paytm",
  other: "Other",
};
const methods: Record<string, string> = {
  upi: "UPI",
  credit_card: "Credit card",
  debit_card: "Debit card",
  net_banking: "Net banking",
  wallet: "Wallet",
  other: "Other",
};

export type CustomerComplaintRow = {
  id: string;
  full_name: string;
  email: string;
  mobile_number: string | null;
  complaint_category: string;
  complaint_type: string;
  merchant_or_platform: string | null;
  payment_gateway: string | null;
  payment_method: string | null;
  transaction_id_or_utr: string | null;
  order_id: string | null;
  transaction_amount: string | number | null;
  complaint_description: string;
  created_at: Date | string;
  investigation: {
    message?: string;
    queue?: string;
    track?: string;
  } | null;
};

export function toCrmCase(row: CustomerComplaintRow) {
  const amount = Number(row.transaction_amount ?? 0);
  const category = categories[row.complaint_category] ?? row.complaint_category;
  const type = types[row.complaint_type] ?? row.complaint_type;
  const investigation = row.investigation;
  const notes = [
    `${category} · ${type}`,
    investigation?.message,
    investigation?.queue ? `Queue: ${investigation.queue}` : "",
    investigation?.track ? `Track: ${investigation.track}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  return {
    id: row.id,
    email: row.email.trim().toLowerCase(),
    name: row.full_name.trim(),
    phone: row.mobile_number?.trim() || "",
    category,
    issue: row.complaint_description.trim(),
    merchant: row.merchant_or_platform?.trim() || "Unknown",
    amount: Number.isFinite(amount) && amount >= 0 ? amount : 0,
    priority: Number.isFinite(amount) && amount >= 5000 ? "High" : "Medium",
    status: "Investigating",
    owner: "Paymate AI",
    notes,
    createdAt: row.created_at,
    gateway: label(gateways, row.payment_gateway),
    method: label(methods, row.payment_method),
    utr: row.transaction_id_or_utr?.trim() || "",
    orderId: row.order_id?.trim() || "",
    agentMessage: investigation?.message || "Complaint received from the customer portal.",
  };
}

function label(map: Record<string, string>, value: string | null) {
  const text = value?.trim();
  if (!text) return "Unknown";
  return map[text] ?? text;
}

function schemaSql() {
  for (const candidate of [
    path.resolve(process.cwd(), "scripts/schema.sql"),
    path.resolve(process.cwd(), "apps/crm/scripts/schema.sql"),
  ]) {
    if (existsSync(candidate)) return readFileSync(candidate, "utf8");
  }
  throw new Error("CRM schema is missing");
}

async function ensureCrmSchema(tx: TransactionSql) {
  const [present] = await tx<{ name: string | null }[]>`
    select to_regclass('paymate_crm.complaints') as name
  `;
  if (present?.name) return;
  for (const statement of schemaSql().split(";")) {
    const sqlText = statement.trim();
    if (sqlText) await tx.unsafe(sqlText);
  }
}

/** Copies customer-portal complaints into the CRM tables the workspace reads. */
export async function syncCustomerComplaints() {
  const sql = database();
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(102934751)`;
    await ensureCrmSchema(tx);
    await tx`savepoint customer_intake`;
    try {
      const columns = await tx<{ column_name: string }[]>`
        select column_name from information_schema.columns
        where table_schema = 'public' and table_name = 'complaints'
      `;
      if (!columns.length) return;
      const names = new Set(columns.map((column) => column.column_name));
      const investigation = names.has("investigation")
        ? tx`c.investigation`
        : tx`null::jsonb`;
      const rows = await tx<CustomerComplaintRow[]>`
        select c.id::text as id, c.full_name, c.email, c.mobile_number, c.complaint_category,
               c.complaint_type, c.merchant_or_platform, c.payment_gateway, c.payment_method,
               c.transaction_id_or_utr, c.order_id, c.transaction_amount, c.complaint_description,
               c.created_at, ${investigation} as investigation
        from complaints c
        where not exists (
          select 1 from paymate_crm.complaints p where p.id = c.id::text
        )
      `;
      for (const row of rows) await publish(tx, toCrmCase(row));
    } catch (error) {
      await tx`rollback to savepoint customer_intake`;
      const code = (error as { code?: string }).code;
      if (code === "42P01" || code === "42703") return;
      throw error;
    }
  });
  await investigatePendingIntakes();
}

async function publish(tx: TransactionSql, item: ReturnType<typeof toCrmCase>) {
  let [user] = await tx<{ id: string }[]>`
    select id from paymate_crm.users where lower(email) = ${item.email}
  `;
  if (!user) {
    await tx`
      insert into paymate_crm.users (id, name, email, phone, verified)
      values (${`USR-${item.id}`}, ${item.name}, ${item.email}, ${item.phone}, false)
    `;
    [user] = await tx<{ id: string }[]>`
      select id from paymate_crm.users where lower(email) = ${item.email}
    `;
  }
  if (!user) return;
  await tx`
    insert into paymate_crm.complaints (
      id, user_id, category, issue, merchant, amount, priority, status, owner, notes,
      created_at, updated_at, resolution, resolution_minutes
    ) values (
      ${item.id}, ${user.id}, ${item.category}, ${item.issue}, ${item.merchant}, ${item.amount},
      ${item.priority}, ${item.status}, ${item.owner}, ${item.notes},
      ${item.createdAt}, ${item.createdAt}, 'Open', 0
    )
    on conflict (id) do nothing
  `;
  await tx`
    insert into paymate_crm.transactions (
      id, complaint_id, utr, order_id, gateway, method, payment_status, order_status, refund_status
    ) values (
      ${`PAY-${item.id}`}, ${item.id}, ${item.utr}, ${item.orderId}, ${item.gateway}, ${item.method},
      'Reported', 'Reported', 'Not initiated'
    )
    on conflict (id) do nothing
  `;
  await tx`
    insert into paymate_crm.activity (
      id, complaint_id, type, actor, description, source, severity, metadata, created_at
    ) values
      (${`EVT-${item.id}`}, ${item.id}, 'Complaint', 'Customer',
       'Complaint received from the customer portal', 'Customer portal', 'Info', '', ${item.createdAt}),
      (${`EVT-${item.id}-agent`}, ${item.id}, 'Agent', 'Paymate AI',
       ${item.agentMessage}, 'Agent', 'Info', ${item.notes}, ${item.createdAt})
    on conflict (id) do nothing
  `;
}
