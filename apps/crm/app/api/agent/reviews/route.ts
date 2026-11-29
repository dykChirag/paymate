import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { investigationSchema } from "../../../../../customer/lib/agent/investigate";
import { database } from "../../../../lib/db";

const query = z.strictObject({
  caseId: z.uuid().optional(),
  limit: z
    .string()
    .regex(/^(?:[1-9]|[1-9][0-9]|100)$/)
    .optional(),
});
const digest = (value: string) => createHash("sha256").update(value).digest();
export const dynamic = "force-dynamic";

function json(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET(request: Request) {
  database();
  const key = process.env.CRON_SECRET?.trim();
  if (!key) return json({ error: "Operator access unavailable" }, 503);
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token || !timingSafeEqual(digest(token), digest(key)))
    return json({ error: "Unauthorized" }, 401);
  const parsed = query.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) return json({ error: "Invalid review query" }, 400);
  try {
    const limit = Number(parsed.data.limit ?? 25);
    const sql = database();
    const rows = parsed.data.caseId
      ? await sql`
          select id, created_at, investigation from paymate_crm.complaints
          where investigation is not null and id = ${parsed.data.caseId}
          order by created_at desc, id
          limit ${limit}
        `
      : await sql`
          select id, created_at, investigation from paymate_crm.complaints
          where investigation is not null
          order by created_at desc, id
          limit ${limit}
        `;
    return json({
      data: rows.map((row) => ({
        id: row.id,
        createdAt: row.created_at,
        investigation: investigationSchema.parse(row.investigation),
      })),
    });
  } catch {
    return json({ error: "Review queue unavailable" }, 503);
  }
}
