import {
  body,
  create,
  fail,
  list,
  missing,
  validResource,
} from "../../../lib/api";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ resource: string }> };
export async function GET(req: Request, ctx: Context) {
  try {
    const { resource } = await ctx.params;
    return validResource(resource)
      ? Response.json(await list(resource, new URL(req.url).searchParams))
      : missing();
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req: Request, ctx: Context) {
  try {
    const { resource } = await ctx.params;
    if (!validResource(resource)) return missing();
    if (resource !== "complaints" && resource !== "users")
      return Response.json(
        { error: "Read-only resource" },
        { status: 405, headers: { Allow: "GET" } },
      );
    const data = await create(resource, await body(req));
    return Response.json(
      { data },
      {
        status: 201,
        headers: { Location: "/api/" + resource + "/" + data.id },
      },
    );
  } catch (e) {
    return fail(e);
  }
}
