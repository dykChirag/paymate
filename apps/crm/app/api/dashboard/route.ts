import { database } from "../../../lib/db";
import { fail } from "../../../lib/api";
import { syncCustomerComplaints } from "../../../lib/sync-customer-complaints";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    await syncCustomerComplaints();
    const db = database();
    const [metrics, categories, trends, approvals] = await db.begin(
      "isolation level repeatable read read only",
      (tx) => [
        tx`select count(*)::int as total_complaints,count(*) filter(where status='Awaiting approval')::int as pending_approvals,coalesce(round(100.0*count(*) filter(where resolution='AI' and status='Resolved')/nullif(count(*),0),1),0) as ai_resolution_percent,round(avg(resolution_minutes) filter(where status='Resolved'),2) as avg_resolution_minutes from paymate_crm.complaints`,
        tx`select category,count(*)::int as total,count(*) filter(where resolution='AI' and status='Resolved')::int as ai_resolved,count(*) filter(where status not in ('Resolved','Escalated','Rejected'))::int as pending,count(*) filter(where status='Escalated')::int as escalated from paymate_crm.complaints group by category order by total desc`,
        tx`select (created_at at time zone 'Asia/Kolkata')::date::text as date,count(*)::int as received,count(*) filter(where status='Resolved')::int as resolved_from_cohort from paymate_crm.complaints group by 1 order by 1`,
        tx`select c.id,u.name,c.amount,c.priority,c.issue,c.merchant from paymate_crm.complaints c join paymate_crm.users u on u.id=c.user_id where c.status='Awaiting approval' order by c.amount desc,c.id`,
      ],
    );
    return Response.json({
      data: { metrics: metrics[0], categories, trends, approvals },
    });
  } catch (e) {
    return fail(e);
  }
}
