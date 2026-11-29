import { readFile } from "node:fs/promises";
import { database } from "../lib/db.ts";
import { cases, actions, initialEvents } from "../app/data.ts";
const db = database();
const instant = (value) => value.replace(" ", "T") + ":00+05:30";
try {
  const schema = await readFile(
    new URL("./schema.sql", import.meta.url),
    "utf8",
  );
  await db.begin(async (sql) => {
    await sql`select pg_advisory_xact_lock(102934750)`;
    await sql.unsafe(schema);
    const users = Array.from(
      new Map(
        cases.map((c) => [
          c.uid,
          {
            id: c.uid,
            name: c.name,
            email: c.email,
            phone: c.phone,
            verified: c.verified,
          },
        ]),
      ).values(),
    );
    await sql`insert into paymate_crm.users ${sql(users)} on conflict(id) do nothing`;
    const complaints = cases.map((c) => ({
      id: c.id,
      user_id: c.uid,
      category: c.category,
      issue: c.issue,
      merchant: c.merchant,
      amount: c.amount,
      priority: c.priority,
      status: c.status,
      owner: c.owner,
      notes: c.notes,
      created_at: instant(c.date + " 15:00"),
      updated_at: instant(c.updated),
      resolution: c.resolution,
      resolution_minutes: c.resolutionMinutes,
    }));
    await sql`insert into paymate_crm.complaints ${sql(complaints)} on conflict(id) do nothing`;
    const payments = cases.map((c) => ({
      id: c.tx,
      complaint_id: c.id,
      utr: c.utr,
      order_id: c.order,
      gateway: c.gateway,
      method: c.method,
      payment_status: c.payment,
      order_status: c.orderState,
      refund_status: c.refund,
    }));
    await sql`insert into paymate_crm.transactions ${sql(payments)} on conflict(id) do nothing`;
    const operations = actions.map(({ caseId, time, ...rest }) => ({
      ...rest,
      complaint_id: caseId,
      created_at: instant(time),
    }));
    await sql`insert into paymate_crm.agent_actions ${sql(operations)} on conflict(id) do nothing`;
    const history = initialEvents.map(({ caseId, time, ...rest }) => ({
      ...rest,
      complaint_id: caseId,
      created_at: instant(time),
    }));
    await sql`insert into paymate_crm.activity ${sql(history)} on conflict(id) do nothing`;
  });
  console.table(
    await db`select (select count(*) from paymate_crm.users) as customers,(select count(*) from paymate_crm.complaints) as complaints,(select count(*) from paymate_crm.transactions) as transactions,(select count(*) from paymate_crm.agent_actions) as actions,(select count(*) from paymate_crm.activity) as events`,
  );
} catch (error) {
  console.error("CRM seed failed:", error.code || error.name);
  process.exitCode = 1;
} finally {
  await db.end();
}
