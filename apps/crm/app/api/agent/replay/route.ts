import { contracts } from "../../../../../customer/lib/agent/tools";
import {
  replay,
  replayInput,
  replayOutput,
} from "../../../../../customer/lib/agent/replay";
import { z } from "zod";

export function GET() {
  return Response.json({
    mode: "simulation",
    request: z.toJSONSchema(replayInput),
    response: z.toJSONSchema(replayOutput),
    tools: contracts(),
  });
}

export async function POST(request: Request) {
  const parsed = replayInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json(
      { error: "Supply a supported scenario ID only." },
      { status: 400 },
    );
  return Response.json(replay(parsed.data));
}
