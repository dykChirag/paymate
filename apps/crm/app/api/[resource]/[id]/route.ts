import {
  body,
  detail,
  fail,
  missing,
  update,
  validResource,
} from "../../../../lib/api";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ resource: string; id: string }> };
export async function GET(_req: Request, ctx: Context) {
  try {
    const { resource, id } = await ctx.params;
    const data = validResource(resource) ? await detail(resource, id) : null;
    return data ? Response.json({ data }) : missing();
  } catch (e) {
    return fail(e);
  }
}
export async function PATCH(req: Request, ctx: Context) {
  try {
    const { resource, id } = await ctx.params;
    if (!validResource(resource)) return missing();
    if (resource !== "complaints")
      return Response.json(
        { error: "Read-only record" },
        { status: 405, headers: { Allow: "GET" } },
      );
    const data = await update(id, await body(req));
    return data ? Response.json({ data }) : missing();
  } catch (e) {
    return fail(e);
  }
}
