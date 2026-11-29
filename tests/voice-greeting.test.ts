import { expect, it } from "vitest";
import { VOICE_SESSION_GREETING } from "../apps/customer/lib/voice-greeting";

it("asks for the complaint details and reads both ids from the receipt", () => {
  expect(VOICE_SESSION_GREETING).toMatch(/I will fill the form for you/i);
  expect(VOICE_SESSION_GREETING).toMatch(/order ID/i);
  expect(VOICE_SESSION_GREETING).toMatch(/transaction ID/i);
  expect(VOICE_SESSION_GREETING).toMatch(/payment screenshot/i);
  expect(VOICE_SESSION_GREETING).toMatch(/Please check them/i);
  expect(VOICE_SESSION_GREETING).not.toMatch(/I will fill the order ID from what you say/i);
  expect(VOICE_SESSION_GREETING).not.toMatch(/I will fill the order ID or the transaction ID\./i);
});
