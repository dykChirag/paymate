import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { loadRootEnv } from "../../../../lib/load-root-env";
import { listInvestigations } from "../../../../lib/complaints-db";
const query = z.strictObject({
  caseId: z.uuid().optional(),
  limit: z
    .string()
    .regex(/^(?:[1-9]|[1-9][0-9]|100)$/)
    .optional(),
});
const digest = (value: string) => createHash("sha256").update(value).digest();
export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export async function GET(request: Request) {
  loadRootEnv();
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
    return json({
      data: await listInvestigations(
        parsed.data.caseId ?? null,
        Number(parsed.data.limit ?? 25),
      ),
    });
  } catch {
    return json({ error: "Review queue unavailable" }, 503);
  }
}
