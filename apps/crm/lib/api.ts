import { database } from "./db";
import { syncCustomerComplaints } from "./sync-customer-complaints";
import { categories, statuses } from "../app/data";

export const resources = {
  complaints: {
    table: "complaints",
    search: [
      "id",
      "name",
      "email",
      "transaction_id",
      "utr",
      "order_id",
      "merchant",
      "issue",
    ],
    filters: [
      "status",
      "category",
      "priority",
      "user_id",
      "owner",
      "gateway",
      "method",
    ],
    sort: "updated_at",
  },
  users: {
    table: "users",
    search: ["id", "name", "email"],
    filters: [],
    sort: "name",
  },
  "agent-actions": {
    table: "agent_actions",
    search: ["id", "complaint_id", "tool", "target"],
    filters: ["status", "risk", "policy", "category", "complaint_id"],
    sort: "created_at",
  },
  activity: {
    table: "activity",
    search: ["id", "complaint_id", "description", "actor"],
    filters: ["type", "actor", "severity", "source", "complaint_id"],
    sort: "created_at",
  },
} as const;
export type Resource = keyof typeof resources;
export function validResource(s: string): s is Resource {
  return Object.hasOwn(resources, s);
}
export class InputError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}
export function fail(e: unknown) {
  if (e instanceof InputError)
    return Response.json({ error: e.message }, { status: e.status });
  const code = (e as { code?: string })?.code;
  if (code === "23505")
    return Response.json(
      { error: "A matching record already exists" },
      { status: 409 },
    );
  if (code === "23503")
    return Response.json({ error: "Unknown related record" }, { status: 400 });
  console.error("[crm]", code || (e instanceof Error ? e.name : "error"));
  return Response.json({ error: "CRM database unavailable" }, { status: 503 });
}
export const missing = () =>
  Response.json({ error: "Record not found" }, { status: 404 });
function source(resource: Resource) {
  const sql = database();
  if (resource === "complaints")
    return sql`select c.*,u.name,u.email,t.id as transaction_id,t.utr,t.order_id,t.gateway,t.method,t.payment_status,t.order_status,t.refund_status from paymate_crm.complaints c join paymate_crm.users u on u.id=c.user_id left join paymate_crm.transactions t on t.complaint_id=c.id`;
  if (resource === "users")
    return sql`select u.*,count(c.id)::int as complaints,count(t.id)::int as transactions,count(c.id) filter(where c.status not in ('Resolved','Rejected'))::int as open_complaints,coalesce(sum(c.amount) filter(where t.id is not null),0) as spending,coalesce(sum(c.amount) filter(where t.refund_status='Verified'),0) as refunds,max(c.updated_at) as last_activity from paymate_crm.users u left join paymate_crm.complaints c on c.user_id=u.id left join paymate_crm.transactions t on t.complaint_id=c.id group by u.id`;
  return sql`select * from paymate_crm.${sql(resources[resource].table)}`;
}
function integer(value: string | null, fallback: number, max: number) {
  if (value === null) return fallback;
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1 || n > max)
    throw new InputError("Invalid pagination");
  return n;
}
export async function list(resource: Resource, params: URLSearchParams) {
  await syncCustomerComplaints();
  const sql = database(),
    def = resources[resource],
    page = integer(params.get("page"), 1, 1000000),
    limit = integer(params.get("limit"), 20, 100);
  let where = sql`true`;
  for (const k of def.filters) {
    const v = params.get(k);
    if (v) where = sql`${where} and ${sql(k)} = ${v}`;
  }
  const q = params.get("q")?.trim();
  if (q) {
    let search = sql`false`;
    for (const k of def.search)
      search = sql`${search} or strpos(lower(${sql(k)}),lower(${q}))>0`;
    where = sql`${where} and (${search})`;
  }
  const direction = resource === "users" ? sql`asc` : sql`desc`;
  const [result] =
    await sql`with filtered as (select * from (${source(resource)}) records where ${where}), subset as (select * from filtered order by ${sql(def.sort)} ${direction},id limit ${limit} offset ${(page - 1) * limit}) select (select count(*)::int from filtered) as total,coalesce((select json_agg(subset order by ${sql(def.sort)} ${direction},id) from subset),'[]'::json) as data`;
  return { ...result, page, limit };
}
export async function detail(resource: Resource, id: string) {
  await syncCustomerComplaints();
  const sql = database();
  const [row] =
    await sql`select * from (${source(resource)}) records where id=${id}`;
  if (!row) return null;
  if (resource === "users")
    row.cases =
      await sql`select * from (${source("complaints")}) records where user_id=${id} order by updated_at desc,id`;
  if (resource === "complaints") {
    row.actions =
      await sql`select * from paymate_crm.agent_actions where complaint_id=${id} order by created_at desc,id`;
    row.activity =
      await sql`select * from paymate_crm.activity where complaint_id=${id} order by created_at desc,id`;
  }
  return row;
}
export async function body(request: Request) {
  const v = await request.json().catch(() => null);
  if (!v || typeof v !== "object" || Array.isArray(v))
    throw new InputError("Expected a JSON object");
  return v as Record<string, unknown>;
}
function field(v: Record<string, unknown>, k: string, max = 200) {
  const s = v[k];
  if (typeof s !== "string" || !s.trim() || s.trim().length > max)
    throw new InputError("Invalid " + k);
  return s.trim();
}
const newId = (prefix: string) => prefix + "-" + crypto.randomUUID();
function priority(v: Record<string, unknown>) {
  const p = field(v, "priority");
  if (!["Low", "Medium", "High", "Critical"].includes(p))
    throw new InputError("Invalid priority");
  return p;
}
function complaintStatus(v: Record<string, unknown>) {
  const s = field(v, "status");
  if (!statuses.includes(s)) throw new InputError("Invalid status");
  return s;
}
export async function create(resource: Resource, v: Record<string, unknown>) {
  const sql = database();
  if (resource === "users") {
    const name = field(v, "name"),
      email = field(v, "email", 254).toLowerCase(),
      phone = v.phone === undefined ? "" : field(v, "phone", 32);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      throw new InputError("Invalid email");
    const [r] =
      await sql`insert into paymate_crm.users(id,name,email,phone) values(${newId("USR")},${name},${email},${phone}) returning *`;
    return r;
  }
  if (resource !== "complaints")
    throw new InputError("Read-only resource", 405);
  const user = field(v, "user_id"),
    category = field(v, "category"),
    issue = field(v, "issue", 2000),
    merchant = field(v, "merchant"),
    amount = v.amount;
  if (
    !categories.includes(category) ||
    typeof amount !== "number" ||
    !Number.isFinite(amount) ||
    amount < 0 ||
    amount >= 1e12 ||
    Number(amount.toFixed(2)) !== amount
  )
    throw new InputError("Invalid category or amount");
  const p = v.priority === undefined ? "Medium" : priority(v);
  return sql.begin(async (tx) => {
    const [r] =
      await tx`insert into paymate_crm.complaints(id,user_id,category,issue,merchant,amount,priority,status,owner) values(${newId("CMP")},${user},${category},${issue},${merchant},${amount},${p},'Created','Unassigned') returning *`;
    await tx`insert into paymate_crm.activity(id,complaint_id,type,actor,description,source,severity,metadata) values(${newId("EVT")},${r.id},'Complaint','CRM','Complaint created','CRM','Info','')`;
    return r;
  });
}
export async function update(id: string, v: Record<string, unknown>) {
  const sql = database(),
    changes: Record<string, string> = {};
  for (const k of Object.keys(v)) {
    if (k === "priority") changes[k] = priority(v);
    else if (k === "status") changes[k] = complaintStatus(v);
    else if (k === "owner" || k === "notes")
      changes[k] = field(v, k, k === "notes" ? 4000 : 100);
    else throw new InputError("Unsupported update field: " + k);
  }
  if (!Object.keys(changes).length) throw new InputError("No fields to update");
  return sql.begin(async (tx) => {
    const [row] =
      await tx`update paymate_crm.complaints set ${tx(changes)},updated_at=now() where id=${id} returning *`;
    if (!row) return null;
    await tx`insert into paymate_crm.activity(id,complaint_id,type,actor,description,source,severity,metadata) values(${newId("EVT")},${id},'Complaint','CRM','Complaint updated','CRM','Info',${Object.keys(changes).join(", ")})`;
    return row;
  });
}
