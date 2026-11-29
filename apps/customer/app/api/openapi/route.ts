import { NextResponse } from "next/server";
import { openApiDocument } from "../../../lib/openapi";

export const dynamic = "force-dynamic";

/** OpenAPI document for Swagger UI. The voice secret is not included. */
export function GET() {
  return NextResponse.json(openApiDocument, {
    headers: { "Cache-Control": "no-store" },
  });
}
