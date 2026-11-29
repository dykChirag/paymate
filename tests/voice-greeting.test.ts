import { expect, it } from "vitest";
import { VOICE_SESSION_GREETING } from "../apps/customer/lib/voice-greeting";

it("asks for the complaint details and leaves both ids to the user", () => {
  expect(VOICE_SESSION_GREETING).toMatch(/I will fill the form for you/i);
  expect(VOICE_SESSION_GREETING).toMatch(/order ID/i);
  expect(VOICE_SESSION_GREETING).toMatch(/transaction ID/i);
  expect(VOICE_SESSION_GREETING).toMatch(/enter those yourself/i);
  expect(VOICE_SESSION_GREETING).not.toMatch(/I will fill the order ID/i);
});
