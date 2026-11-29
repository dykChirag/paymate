import { expect, it } from "vitest";
import {
  FORM_FILL_SAMPLE,
  VOICE_SESSION_TEXT_SAMPLE,
  openApiDocument,
} from "../apps/customer/lib/openapi";

it("prefills the voice session and form-fill samples", () => {
  const spec = JSON.stringify(openApiDocument);
  expect(spec).toContain(VOICE_SESSION_TEXT_SAMPLE.mode);
  expect(spec).toContain(FORM_FILL_SAMPLE.transcript);
  expect(spec).toContain("x-form-fill-grant");
  expect(FORM_FILL_SAMPLE.transcript).toMatch(/payment_failed/);
  expect(FORM_FILL_SAMPLE.transcript).toMatch(/gateway_timeout/);
  expect(FORM_FILL_SAMPLE.transcript).not.toMatch(/order id/i);
  expect(FORM_FILL_SAMPLE.transcript).not.toMatch(/transaction id/i);
});
